import { IsObject, IsOptional, IsString, Length } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class CreateGeoZoneDto {
  @ApiProperty({ example: 'SIMF-CENTER' })
  @IsString()
  @Length(2, 60)
  code!: string;

  @ApiProperty({ example: 'Симферополь — центр' })
  @IsString()
  name!: string;

  @ApiProperty({ required: false, example: '#1976D2' })
  @IsOptional()
  @IsString()
  color?: string;

  @ApiProperty({
    description: 'GeoJSON Polygon или MultiPolygon',
    example: {
      type: 'Polygon',
      coordinates: [
        [
          [33.99, 44.93],
          [34.15, 44.93],
          [34.15, 45.0],
          [33.99, 45.0],
          [33.99, 44.93],
        ],
      ],
    },
  })
  @IsObject()
  geojson!: { type: 'Polygon' | 'MultiPolygon'; coordinates: unknown };
}
