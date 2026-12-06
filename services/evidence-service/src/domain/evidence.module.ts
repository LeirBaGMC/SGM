import { Module } from "@nestjs/common";
import { EvidenceController } from "./evidence.controller";
import { EvidenceService } from "./evidence.service";
import { AcademicClient } from "./academic";
import { Projections } from "./projections";
import { storage, StorageProvider } from "./storage";
@Module({
  controllers: [EvidenceController],
  providers: [
    EvidenceService,
    AcademicClient,
    Projections,
    { provide: StorageProvider, useFactory: storage },
  ],
})
export class EvidenceModule {}
