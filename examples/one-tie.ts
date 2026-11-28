import { sampleFrames, type Path } from '../reference/geometry';
import { instance } from '../reference/gltf/placement';
import type { Construction, Content } from '../reference/gltf/native';

export function oneTie({ path, tie, distance }: { path: Path; tie: Content; distance: number }): Construction {
    return instance(tie, sampleFrames(path, [distance]));
}
