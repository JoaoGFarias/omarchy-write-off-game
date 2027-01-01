// The people of this game. How they stroll, run and get hit is in shared/crowd.js; what is different here is handed to it.
import { crowd } from './shared/crowd.js';
import { spec } from './motor.js';

const townsfolk = crowd({ spec });
export const { newPerson, nextGoal, scare, tread, stroll, struck, dodge, wound, doorstep } = townsfolk;
export const { girth: GIRTH, strolls: STROLL, runs: RUN, looks: LOOKS } = townsfolk;
