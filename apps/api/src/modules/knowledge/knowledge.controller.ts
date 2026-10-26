import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Param,
  Body,
  Query,
} from '@nestjs/common';
import { KnowledgeService } from './knowledge.service';

@Controller('knowledge')
export class KnowledgeController {
  constructor(private readonly knowledgeService: KnowledgeService) {}

  @Post()
  async create(
    @Body() body: {
      projectId: string;
      category: string;
      question: string;
      answer: string;
      priority?: number;
    },
  ) {
    return this.knowledgeService.create(body);
  }

  @Get('project/:projectId')
  async findByProject(
    @Param('projectId') projectId: string,
    @Query('category') category?: string,
  ) {
    return this.knowledgeService.findByProject(projectId, category);
  }

  @Patch(':id')
  async update(
    @Param('id') id: string,
    @Body() body: { question?: string; answer?: string; priority?: number },
  ) {
    return this.knowledgeService.update(id, body);
  }

  @Patch(':id/approve')
  async approve(@Param('id') id: string) {
    return this.knowledgeService.approve(id);
  }

  @Delete(':id')
  async delete(@Param('id') id: string) {
    return this.knowledgeService.delete(id);
  }
}
