import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { IsIn, IsOptional, IsString } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

import { UsersService } from './users.service';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto, PRESENCE_VALUES } from './dto/update-user.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RbacGuard } from '../auth/guards/rbac.guard';
import { RequirePermissions } from '../auth/decorators/permissions.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { JwtPayload } from '../auth/services/token.service';

/**
 * DTO для самостоятельного редактирования профиля.
 * Никаких ролей, статуса аккаунта или пароля — только личные поля.
 */
class UpdateMyProfileDto {
  @ApiProperty({ required: false }) @IsOptional() @IsString() fullName?: string;
  @ApiProperty({ required: false }) @IsOptional() @IsString() phone?: string;
  @ApiProperty({ required: false }) @IsOptional() @IsString() position?: string;
  @ApiProperty({ required: false }) @IsOptional() @IsString() bio?: string;
  @ApiProperty({ required: false, enum: PRESENCE_VALUES })
  @IsOptional() @IsString() @IsIn(PRESENCE_VALUES as unknown as string[])
  presenceStatus?: string;
}

@ApiTags('users')
@ApiBearerAuth('access-token')
@UseGuards(JwtAuthGuard, RbacGuard)
@Controller('users')
export class UsersController {
  constructor(private readonly users: UsersService) {}

  @Get()
  @RequirePermissions('security:user:read')
  @ApiOperation({ summary: 'Список пользователей текущего тенанта' })
  list(
    @CurrentUser() user: JwtPayload,
    @Query('search') search?: string,
    @Query('take') take = '25',
    @Query('skip') skip = '0',
  ) {
    return this.users.list(user.tenantId, { search, take: Number(take), skip: Number(skip) });
  }

  @Get(':id')
  @RequirePermissions('security:user:read')
  byId(@CurrentUser() user: JwtPayload, @Param('id', ParseUUIDPipe) id: string) {
    return this.users.byId(user.tenantId, id);
  }

  @Post()
  @RequirePermissions('security:user:write')
  @ApiOperation({ summary: 'Создать пользователя' })
  create(@CurrentUser() user: JwtPayload, @Body() dto: CreateUserDto) {
    return this.users.create({ tenantId: user.tenantId, ...dto });
  }

  /**
   * Редактирование собственного профиля. Доступно ЛЮБОМУ авторизованному
   * пользователю без RBAC-permission'ов: меняются только ФИО, телефон,
   * должность, био и статус присутствия.
   *
   * ВАЖНО: маршрут объявлен ДО `:id`, иначе `me` попадёт в `ParseUUIDPipe`.
   */
  @Patch('me')
  @ApiOperation({ summary: 'Редактировать собственный профиль' })
  updateMe(@CurrentUser() user: JwtPayload, @Body() dto: UpdateMyProfileDto) {
    return this.users.update(user.tenantId, user.sub, dto);
  }

  @Patch(':id')
  @RequirePermissions('security:user:write')
  @ApiOperation({ summary: 'Редактировать пользователя (email, ФИО, роли, статус, сброс пароля)' })
  update(
    @CurrentUser() user: JwtPayload,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateUserDto,
  ) {
    return this.users.update(user.tenantId, id, dto);
  }

  @Delete(':id')
  @RequirePermissions('security:user:write')
  async remove(@CurrentUser() user: JwtPayload, @Param('id', ParseUUIDPipe) id: string) {
    await this.users.softDelete(user.tenantId, id);
    return { ok: true };
  }
}
