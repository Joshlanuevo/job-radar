import { SetMetadata } from "@nestjs/common";

export const IS_PUBLIC = 'isPublic';

// Marks a route as reachable without login (the guard is global)
export const Public = () => SetMetadata(IS_PUBLIC, true);