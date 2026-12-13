export function coordinates(body) {
  const read = (v, max) => {
    if ((typeof v !== 'number' && typeof v !== 'string') || String(v).trim() === '') throw Object.assign(new Error('Both coordinates are required.'), {status:400});
    const n = Number(v);
    if (!Number.isFinite(n) || Math.abs(n) > max) throw Object.assign(new Error('Coordinates are outside the valid map range.'), {status:400});
    return n;
  };
  // Web Mercator tile maps cannot represent the poles.
  return { latitude: read(body?.latitude, 85.05112878), longitude: read(body?.longitude, 180) };
}
export function supportDetails(body) {
  const name = typeof body?.name === 'string' ? body.name.trim() : '';
  const kind = body?.kind;
  const notes = typeof body?.notes === 'string' ? body.notes.trim() : '';
  if (!name || name.length > 100 || notes.length > 300 || !['medical','assistance','water'].includes(kind)) throw Object.assign(new Error('Enter a valid support point name, type and notes.'), {status:400});
  return { name, kind, notes, ...coordinates(body) };
}
