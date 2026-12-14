// The same effective settings must select the same short SDK key in Node and in the browser.
export function rulesKey(prefix, rules) {
  const text = JSON.stringify(rules, (_, value) => value && typeof value === 'object' && !Array.isArray(value)
    ? Object.fromEntries(Object.keys(value).sort().map(key => [key, value[key]])) : value);
  let hash = 0xcbf29ce484222325n;
  for (let i = 0; i < text.length; i++)
    hash = BigInt.asUintN(64, (hash ^ BigInt(text.charCodeAt(i))) * 0x100000001b3n);
  return prefix + '_' + hash.toString(16).padStart(16, '0');
}
