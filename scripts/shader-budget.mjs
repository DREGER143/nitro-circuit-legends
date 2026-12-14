// Compare complete source digests. The 16-character IDs in reports are for human inspection.
export function allowedShaderHashes(city, vehicleException, pack) {
  if (pack.id !== vehicleException.id || pack.sha256 !== vehicleException.packSha256)
    throw Error('Review the moving-parts shader exception against the current vehicles-kit pin');
  return [...city, ...vehicleException.hashes];
}

export function outsideShaderBudget(observed, city, vehicleException, pack) {
  const allowed = new Set(allowedShaderHashes(city, vehicleException, pack));
  return [...observed].filter(hash => !allowed.has(hash)).sort();
}
