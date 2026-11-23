/** Country list for delegation forms — name + ISO code, with emoji flag. */
export const COUNTRIES = [
  ["Afghanistan","AF"],["Argentina","AR"],["Australia","AU"],["Austria","AT"],
  ["Bahrain","BH"],["Bangladesh","BD"],["Belgium","BE"],["Brazil","BR"],
  ["Canada","CA"],["Chile","CL"],["China","CN"],["Colombia","CO"],
  ["Czech Republic","CZ"],["Denmark","DK"],["Egypt","EG"],["Finland","FI"],
  ["France","FR"],["Germany","DE"],["Greece","GR"],["Hungary","HU"],
  ["India","IN"],["Indonesia","ID"],["Iran","IR"],["Iraq","IQ"],
  ["Ireland","IE"],["Israel","IL"],["Italy","IT"],["Japan","JP"],
  ["Jordan","JO"],["Kazakhstan","KZ"],["Kenya","KE"],["Kuwait","KW"],
  ["Lebanon","LB"],["Luxembourg","LU"],["Malaysia","MY"],["Mexico","MX"],
  ["Morocco","MA"],["Netherlands","NL"],["New Zealand","NZ"],["Nigeria","NG"],
  ["Norway","NO"],["Oman","OM"],["Pakistan","PK"],["Philippines","PH"],
  ["Poland","PL"],["Portugal","PT"],["Qatar","QA"],["Romania","RO"],
  ["Russia","RU"],["Saudi Arabia","SA"],["Singapore","SG"],["South Africa","ZA"],
  ["South Korea","KR"],["Spain","ES"],["Sri Lanka","LK"],["Sweden","SE"],
  ["Switzerland","CH"],["Thailand","TH"],["Turkey","TR"],["UAE","AE"],
  ["Ukraine","UA"],["United Kingdom","GB"],["United States","US"],
  ["Uzbekistan","UZ"],["Vietnam","VN"],
];

export const flagOf = (code) =>
  code
    ? code.toUpperCase().replace(/./g, (c) =>
        String.fromCodePoint(127397 + c.charCodeAt(0)))
    : "";

/** Flag for a stored country name (case-insensitive). */
export const countryFlag = (name) => {
  if (!name) return "";
  const hit = COUNTRIES.find(([n]) => n.toLowerCase() === String(name).trim().toLowerCase());
  return hit ? flagOf(hit[1]) : "🏳️";
};

/** ISO2 code for a stored country name (case-insensitive), or null. */
export const codeOf = (name) => {
  if (!name) return null;
  const hit = COUNTRIES.find(([n]) => n.toLowerCase() === String(name).trim().toLowerCase());
  return hit ? hit[1].toLowerCase() : null;
};

/** Real flag image URL (works on Windows too, where emoji flags don't render). */
export const flagUrl = (name, size = 80) => {
  const c = codeOf(name);
  return c ? `https://flagcdn.com/w${size}/${c}.png` : null;
};
