import { Injectable, ServiceUnavailableException } from "@nestjs/common";
import { AuthUser, Rol } from "@sgm/auth";
import {
  CognitoIdentityProviderClient,
  AdminGetUserCommand,
  AdminListGroupsForUserCommand,
  AdminAddUserToGroupCommand,
  AdminRemoveUserFromGroupCommand,
  AdminEnableUserCommand,
  AdminDisableUserCommand,
} from "@aws-sdk/client-cognito-identity-provider";
import { IdentityProvider, IdentityProfile } from "./identity.provider";

@Injectable()
export class CognitoProvider extends IdentityProvider {
  private readonly client = new CognitoIdentityProviderClient({
    region: process.env.AWS_REGION ?? "us-east-1",
    maxAttempts: 3,
  });
  private get pool(): string {
    return process.env.COGNITO_USER_POOL_ID ?? "";
  }

  async profile(user: AuthUser): Promise<IdentityProfile> {
    try {
      const result = await this.client.send(
        new AdminGetUserCommand({
          UserPoolId: this.pool,
          Username: user.username,
        }),
      );
      const attrs = Object.fromEntries(
        (result.UserAttributes ?? []).map((a) => [a.Name, a.Value ?? ""]),
      );
      if (!attrs.email || attrs.sub !== user.sub)
        throw new Error("Cognito no entregó un perfil válido");
      return {
        email: attrs.email,
        nombres: attrs.given_name ?? attrs.name ?? "",
        apellidos: attrs.family_name ?? "",
      };
    } catch {
      const local = await this.profileFromUserInfo(user);
      if (local) return local;
      throw new ServiceUnavailableException(
        "No se pudo consultar el perfil de Cognito.",
      );
    }
  }

  /**
   * Solo desarrollo local: si COGNITO_DOMAIN está definido y no hay credenciales de AWS con acceso
   * al User Pool, el perfil sale de /oauth2/userInfo con el Access Token del propio usuario.
   */
  private async profileFromUserInfo(
    user: AuthUser,
  ): Promise<IdentityProfile | null> {
    const domain = process.env.COGNITO_DOMAIN;
    if (!domain || !user.accessToken) return null;
    try {
      const res = await fetch(`${domain.replace(/\/$/, "")}/oauth2/userInfo`, {
        headers: { Authorization: `Bearer ${user.accessToken}` },
      });
      if (!res.ok) return null;
      const attrs = (await res.json()) as Record<string, string | undefined>;
      if (!attrs.email || attrs.sub !== user.sub) return null;
      return {
        email: attrs.email,
        nombres: attrs.given_name ?? attrs.name ?? "",
        apellidos: attrs.family_name ?? "",
      };
    } catch {
      return null;
    }
  }

  async replaceRoles(username: string, roles: Rol[]): Promise<void> {
    const base = { UserPoolId: this.pool, Username: username };
    const managed: string[] = ["admin", "coordinador", "tutor", "postulante"];
    const previous: string[] = [];
    try {
      let NextToken: string | undefined;
      do {
        const result = await this.client.send(
          new AdminListGroupsForUserCommand({ ...base, NextToken }),
        );
        previous.push(
          ...(result.Groups ?? [])
            .map((g) => g.GroupName ?? "")
            .filter((g) => managed.includes(g)),
        );
        NextToken = result.NextToken;
      } while (NextToken);
      // Revocar primero: un fallo parcial nunca concede más privilegios de los solicitados.
      for (const name of previous.filter((g) => !roles.includes(g as Rol)))
        await this.client.send(
          new AdminRemoveUserFromGroupCommand({ ...base, GroupName: name }),
        );
      for (const name of roles.filter((g) => !previous.includes(g)))
        await this.client.send(
          new AdminAddUserToGroupCommand({ ...base, GroupName: name }),
        );
    } catch {
      throw new ServiceUnavailableException(
        "No se completó la sincronización de roles. Reintenta la misma operación.",
      );
    }
  }

  async setEnabled(username: string, enabled: boolean): Promise<void> {
    const input = { UserPoolId: this.pool, Username: username };
    try {
      await this.client.send(
        enabled
          ? new AdminEnableUserCommand(input)
          : new AdminDisableUserCommand(input),
      );
    } catch {
      throw new ServiceUnavailableException(
        "No se pudo cambiar el estado en Cognito.",
      );
    }
  }
}
