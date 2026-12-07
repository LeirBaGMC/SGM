import { Module } from "@nestjs/common";
import { NotificationsController } from "./controller";
import { Notifications } from "./notifications";
import {
  MailProvider,
  mailProvider,
  SchedulerSource,
  schedulerSource,
  Workers,
} from "./workers";
@Module({
  controllers: [NotificationsController],
  providers: [
    Notifications,
    Workers,
    { provide: MailProvider, useFactory: mailProvider },
    { provide: SchedulerSource, useFactory: schedulerSource },
  ],
})
export class NotificationsModule {}
