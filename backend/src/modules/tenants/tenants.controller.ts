import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { IsInt, IsOptional, IsString, Length, Matches } from 'class-validator';

import { TenantsService } from './tenants.service';
import { CreateTenantDto } from './dto/create-tenant.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RbacGuard } from '../auth/guards/rbac.guard';
import { RequirePermissions } from '../auth/decorators/permissions.decorator';
import { Public } from '../auth/decorators/public.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { JwtPayload } from '../auth/services/token.service';

class CreateRequestTypeDto {
  @IsString() @Length(1, 60) @Matches(/^[A-Z0-9_]+$/)
  code!: string;

  @IsString() @Length(1, 200)
  name!: string;

  @IsOptional() @IsString()
  color?: string;

  @IsOptional() @IsString()
  icon?: string;

  @IsOptional() @IsInt()
  slaResponseMin?: number;

  @IsOptional() @IsInt()
  slaResolveMin?: number;
}

class ApplyIndustryDto {
  @IsString() @Length(1, 60)
  code!: string;
}

@ApiTags('tenants')
@Controller('tenants')
export class TenantsController {
  constructor(private readonly tenants: TenantsService) {}

  @Public()
  @Get('industries')
  @ApiOperation({ summary: 'Получить список отраслевых шаблонов' })
  industries() {
    return this.tenants.listIndustries();
  }

  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth('access-token')
  @Get('me/configuration')
  @ApiOperation({ summary: 'Текущая конфигурация арендатора (отрасль, терминология, цвета)' })
  myConfiguration(@CurrentUser() user: JwtPayload) {
    return this.tenants.getMyConfiguration(user.tenantId);
  }

  @UseGuards(JwtAuthGuard, RbacGuard)
  @ApiBearerAuth('access-token')
  @Patch('me/industry')
  @RequirePermissions('security:user:write')
  @ApiOperation({ summary: 'Применить или сменить отраслевой шаблон' })
  applyIndustry(@CurrentUser() user: JwtPayload, @Body() dto: ApplyIndustryDto) {
    return this.tenants.applyIndustryTemplate(user.tenantId, dto.code);
  }

  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth('access-token')
  @Post('me/onboarding/complete')
  @ApiOperation({ summary: 'Отметить онбординг как завершённый (без смены отрасли)' })
  completeOnboarding(@CurrentUser() user: JwtPayload) {
    return this.tenants.completeOnboarding(user.tenantId);
  }

  @UseGuards(JwtAuthGuard, RbacGuard)
  @ApiBearerAuth('access-token')
  @Get('me/request-types')
  @RequirePermissions('requests:request:read')
  @ApiOperation({ summary: 'Типы заявок текущего тенанта' })
  myRequestTypes(@CurrentUser() user: JwtPayload) {
    return this.tenants.listRequestTypes(user.tenantId);
  }

  @UseGuards(JwtAuthGuard, RbacGuard)
  @ApiBearerAuth('access-token')
  @Post('me/request-types')
  @RequirePermissions('catalog:type:write')
  @ApiOperation({ summary: 'Создать тип заявки' })
  createRequestType(@CurrentUser() user: JwtPayload, @Body() dto: CreateRequestTypeDto) {
    return this.tenants.createRequestType(user.tenantId, dto);
  }

  @UseGuards(JwtAuthGuard, RbacGuard)
  @ApiBearerAuth('access-token')
  @Delete('me/request-types/:id')
  @RequirePermissions('catalog:type:write')
  @ApiOperation({ summary: 'Удалить тип заявки' })
  async deleteRequestType(@CurrentUser() user: JwtPayload, @Param('id', ParseUUIDPipe) id: string) {
    await this.tenants.deleteRequestType(user.tenantId, id);
    return { ok: true };
  }

  @UseGuards(JwtAuthGuard, RbacGuard)
  @ApiBearerAuth('access-token')
  @Get()
  @RequirePermissions('security:user:read')
  @ApiOperation({ summary: 'Список тенантов' })
  list() {
    return this.tenants.list();
  }

  @UseGuards(JwtAuthGuard, RbacGuard)
  @ApiBearerAuth('access-token')
  @Get(':id')
  @RequirePermissions('security:user:read')
  byId(@Param('id', ParseUUIDPipe) id: string) {
    return this.tenants.getById(id);
  }

  @UseGuards(JwtAuthGuard, RbacGuard)
  @ApiBearerAuth('access-token')
  @Post()
  @RequirePermissions('security:user:write')
  @ApiOperation({ summary: 'Создать тенанта по отраслевому шаблону' })
  create(@Body() dto: CreateTenantDto) {
    return this.tenants.create(dto);
  }
}
