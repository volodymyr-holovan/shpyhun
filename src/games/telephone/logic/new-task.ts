/** The next task out of what this phone has not seen lately. */
import { decksOf } from '../state/store';
import type { Task } from './chain';
import { drawTask, lists } from './tasks';

/** A task for this table; `not`: the ones that are on it already. */
export const newTask = (not: readonly Task[] = []): Task => drawTask(lists.value, decksOf(lists.value), not);
