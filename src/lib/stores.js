import {writable} from 'svelte/store';

export const scores = writable([]);
//{name: "playerA", active: true, score: 0}, {name: "playerB", active: false, score: 0}