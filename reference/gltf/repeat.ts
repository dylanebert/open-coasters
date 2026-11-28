import { repeatFrames, type RepeatOptions } from '../repeat';
import { instance } from './placement';
import type { Content, Construction } from './native';

/** Place content at regular path distances. Span filtering does not reset
 * phase, and the path endpoint is never a candidate. */
export function repeat(content: Content, options: RepeatOptions): Construction {
    const frames = repeatFrames(options);
    return instance(content, frames);
}
