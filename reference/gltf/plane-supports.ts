import { supportPoses, type Plane } from '../plane-supports';
import type { Frame } from '../geometry';
import { instance } from './placement';
import type { Content } from './native';
import { requireDiagnosticPost } from './support-native';

export function planeSupports(attachments: readonly Frame[], terrain: Plane, post: Content) {
    const poses = supportPoses(attachments, terrain);
    requireDiagnosticPost(post);
    return instance(post, poses);
}
