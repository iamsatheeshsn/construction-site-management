// What every new account starts with: the four standard budget categories and the usual materials.

export const CATEGORIES = [
  { id: "materials", name: "Materials", nameMl: "സാമഗ്രികൾ", share: 0.52, color: "#2F6BFF" },
  { id: "labour", name: "Labour", nameMl: "കൂലി", share: 0.34, color: "#F59E0B" },
  { id: "transport", name: "Equipment & Transportation", nameMl: "ഉപകരണങ്ങളും ഗതാഗതവും", share: 0.08, color: "#8B5CF6" },
  { id: "misc", name: "Miscellaneous", nameMl: "മറ്റുള്ളവ", share: 0.06, color: "#EC4899" },
];

export const MATERIALS = [
  { id: "cement", name: "Cement (OPC 53)", shortName: "Cement", nameMl: "സിമന്റ്", groupName: "Cement", unit: "Bags" },
  { id: "msand", name: "M-Sand", shortName: "M-Sand", nameMl: "എം-സാൻഡ്", groupName: "Sand", unit: "cft" },
  { id: "psand", name: "P-Sand (plastering)", shortName: "P-Sand", nameMl: "പി-സാൻഡ്", groupName: "Sand", unit: "cft" },
  { id: "m20", name: "Metal 20 mm", shortName: "Metal 20mm", nameMl: "മെറ്റൽ 20mm", groupName: "Metal", unit: "cft" },
  { id: "m40", name: "Metal 40 mm", shortName: "Metal 40mm", nameMl: "മെറ്റൽ 40mm", groupName: "Metal", unit: "cft" },
  { id: "steel", name: "TMT Steel Fe500D", shortName: "Steel", nameMl: "കമ്പി", groupName: "Steel", unit: "kg" },
  { id: "bricks", name: "Wire-cut Bricks", shortName: "Bricks", nameMl: "ഇഷ്ടിക", groupName: "Bricks", unit: "Nos" },
  { id: "blocks", name: 'Solid Blocks 8"', shortName: "Solid Blocks", nameMl: "സോളിഡ് ബ്ലോക്ക്", groupName: "Bricks", unit: "Nos" },
  { id: "tiles", name: "Vitrified Tiles 2×2", shortName: "Tiles", nameMl: "ടൈൽസ്", groupName: "Tiles", unit: "sqft" },
  { id: "wood", name: "Anjili Wood", shortName: "Wood", nameMl: "തടി", groupName: "Wood", unit: "cft" },
];
