// First import of the game (main.js). Math.hypot takes any number of arguments, so browsers build a list for every call: a hundred thousand bytes of rubbish
// in a step of this game, and five to ten times slower than the root itself. Up to four numbers it is now plain arithmetic that the browser can put in place.
// Modules keep their `hyp = Math.hypot`; it only has to stand here before they are read.
const all = Math.hypot, sqrt = Math.sqrt;
Math.hypot = function hypot(a = 0, b = 0, c = 0, d = 0) { return arguments.length > 4 ? all.apply(Math, arguments) : sqrt(a * a + b * b + c * c + d * d); };
