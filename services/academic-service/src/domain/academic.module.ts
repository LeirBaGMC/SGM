import { Module } from "@nestjs/common";
import { AcademicController } from "./academic.controller";
import { AcademicService } from "./academic.service";
import { IdentityProvider } from "./identity.provider";
import { CognitoProvider } from "./cognito.provider";

@Module({
  controllers: [AcademicController],
  providers: [
    AcademicService,
    { provide: IdentityProvider, useClass: CognitoProvider },
  ],
})
export class AcademicModule {}
