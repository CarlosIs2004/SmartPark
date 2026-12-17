import { Type } from 'class-transformer';
import { IsNumber, IsOptional } from 'class-validator';

/** Starting point in metres. Without it the route starts at the entrance. */
export class OrigenDto {
  @IsOptional() @Type(() => Number) @IsNumber() x?: number;
  @IsOptional() @Type(() => Number) @IsNumber() y?: number;
}
