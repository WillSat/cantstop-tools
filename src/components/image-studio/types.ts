export type ImageHandoffSource = 'crop' | 'collage' | 'slice';

export interface ImageHandoff {
  id: number;
  files: File[];
  source: ImageHandoffSource;
}
