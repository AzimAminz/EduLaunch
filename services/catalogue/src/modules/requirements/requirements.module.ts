import { Module } from '@nestjs/common';
import { RequirementRepository } from './domain/requirement.repository.js';
import { DrizzleRequirementRepository } from './infrastructure/drizzle-requirement.repository.js';
import {
  CopyRequirementToProgrammes,
  CreateRequirementDraft,
  DiscardRequirementDraft,
  EditRequirementDraft,
  GetPublishedRequirements,
  PublishRequirement,
} from './application/requirement-workflow.use-cases.js';
import { RequirementsController } from './presentation/requirements.controller.js';

@Module({
  controllers: [RequirementsController],
  providers: [{ provide: RequirementRepository, useClass: DrizzleRequirementRepository }, CreateRequirementDraft, PublishRequirement, GetPublishedRequirements, EditRequirementDraft, DiscardRequirementDraft, CopyRequirementToProgrammes],
  exports: [RequirementRepository],
})
export class RequirementsModule {}
