import { IsArray, IsBoolean, IsObject, IsOptional, IsString, Length, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty } from '@nestjs/swagger';

export class WorkflowStateDto {
  @ApiProperty() @IsString() @Length(1, 60) code!: string;
  @ApiProperty() @IsString() name!: string;
  @ApiProperty({ required: false }) @IsOptional() @IsString() color?: string;
  @ApiProperty({ required: false }) @IsOptional() @IsString() icon?: string;
  @ApiProperty({ required: false }) @IsOptional() @IsBoolean() isFinal?: boolean;
  @ApiProperty({ required: false }) @IsOptional() @IsObject() onEnter?: object;
  @ApiProperty({ required: false }) @IsOptional() @IsObject() onExit?: object;
}

export class WorkflowTransitionDto {
  @ApiProperty() @IsString() from!: string;
  @ApiProperty() @IsString() to!: string;
  @ApiProperty() @IsString() event!: string;
  @ApiProperty({ required: false }) @IsOptional() @IsObject() guard?: object;
  @ApiProperty({ required: false }) @IsOptional() @IsObject() actions?: object;
}

export class UpsertWorkflowDto {
  @ApiProperty() @IsString() @Length(1, 60) code!: string;
  @ApiProperty() @IsString() name!: string;
  @ApiProperty() @IsString() initialStateCode!: string;

  @ApiProperty({ type: [WorkflowStateDto] })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => WorkflowStateDto)
  states!: WorkflowStateDto[];

  @ApiProperty({ type: [WorkflowTransitionDto] })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => WorkflowTransitionDto)
  transitions!: WorkflowTransitionDto[];
}
