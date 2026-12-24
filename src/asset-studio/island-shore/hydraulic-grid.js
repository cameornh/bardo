// Shared by hydraulic columns and the local circulation field.
export const CELL=.125, AREA=CELL*CELL, stride=1048576;
export const key=(i,j)=>i+stride*j;

// How much of the local column's motion is resolved explicitly? Below
// an unbreached sill there is no background orbital current or exchange.
export const resolvedFraction=c=>c.isolated?1:(c.finite??0);
