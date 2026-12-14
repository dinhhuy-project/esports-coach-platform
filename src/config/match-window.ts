// Maximum matches used by every new calculation/import.
export const matchWindow = 20;
// Read compatibility only; never use to generate/fetch new evidence.
export const legacyMatchWindow = 50;
export function boundedMatchWindow(value: number = matchWindow) {
 if(!Number.isInteger(value)||value<1)throw new RangeError("Invalid match window");
 return Math.min(value,matchWindow);
}
