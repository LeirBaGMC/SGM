import { Module } from "@nestjs/common";
import { Followup } from "./followup";
import { FollowupController } from "./controller";
import { Projections } from "./projections";
@Module({
  controllers: [FollowupController],
  providers: [Followup, Projections],
})
export class FollowupModule {}
