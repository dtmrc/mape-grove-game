// The Ghost of John quest, redone 2026-12-17: The Missing Hens (hens.js) up to John's story and the A / B / C choice, then
// every route of Never Enough (johnfate.js) to its boss and ending, and a lost fight. Same walkthrough as
// tools/qa/scenarios/johnfate.cjs, without the shots.
module.exports = {
  name: 'hens', desc: 'hens go missing, clues, John explains, choice A/B/C, demands, Hell intake, terror, three bosses, endings',
  async run({ S, check }) { await require('../scenarios/johnfate.cjs')({ S, check, shot: async () => {} }); },
};
