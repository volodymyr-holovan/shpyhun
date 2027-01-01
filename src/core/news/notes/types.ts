/** Patch notes, newest first (docs/RELEASING.md): one file per language, the same versions in each. */
import type { SceneId } from '../scenes';

/** One page of a version that shows its news in pictures. */
export interface Page {
  scene: SceneId;
  title: string;
  text: string;
}
export interface Note {
  version: string;
  title: string;
  pages?: readonly Page[];
  lines: readonly string[];
}
