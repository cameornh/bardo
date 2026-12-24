// Shared by hydraulic columns and the local circulation field.
export const CELL=.125, AREA=CELL*CELL, stride=1048576;
export const key=(i,j)=>i+stride*j;
