import { frame, type Frame } from '../geometry';
import { mapList } from '../list';
import { contentValue, constructionValue, type Content, type Construction } from './native';

export function instance(content: Content, frames: readonly Frame[]): Construction {
    const placements = mapList(frames, 'instance frames', f => ({ content, frame: frame(f) }));
    if (placements.length === 0) contentValue(content);
    return constructionValue({ placements });
}
/** Concatenate placements in input order, keeping duplicates and snapshot identities. */
export function join(constructions: readonly Construction[]): Construction { return constructionValue({ placements: mapList(constructions, 'constructions', c => constructionValue(c).placements).flat() }); }
