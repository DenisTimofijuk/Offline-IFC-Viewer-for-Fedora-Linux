// Resolve only the project's declared length units. Never infer units from size.
const prefixes = { EXA: 1e18, PETA: 1e15, TERA: 1e12, GIGA: 1e9, MEGA: 1e6,
  KILO: 1e3, HECTO: 1e2, DECA: 1e1, DECI: 1e-1, CENTI: 1e-2, MILLI: 1e-3,
  MICRO: 1e-6, NANO: 1e-9, PICO: 1e-12, FEMTO: 1e-15, ATTO: 1e-18 };
const value = item => item && typeof item === 'object' && 'value' in item ? item.value : item;
export function resolveLengthUnit(api, model, types) {
  const unknown = { verified: false, metresPerUnit: null, label: 'unverified units' };
  try {
    const line = ref => api.GetLine(model, value(ref));
    const resolve = (unit, seen = new Set()) => {
      if (!unit || seen.has(unit.expressID) || seen.size > 8 || value(unit.UnitType) !== 'LENGTHUNIT') throw new Error();
      seen.add(unit.expressID);
      if (unit.type === types.IFCSIUNIT && value(unit.Name) === 'METRE') {
        const prefix = value(unit.Prefix);
        const factor = prefix == null ? 1 : prefixes[prefix];
        if (!factor) throw new Error();
        return { factor, label: prefix ? `${prefix.toLowerCase()}metre` : 'metre' };
      }
      if (unit.type !== types.IFCCONVERSIONBASEDUNIT) throw new Error();
      const conversion = line(unit.ConversionFactor);
      const amount = Number(value(conversion.ValueComponent));
      const base = resolve(line(conversion.UnitComponent), seen);
      if (!(amount > 0) || !Number.isFinite(amount * base.factor)) throw new Error();
      return { factor: amount * base.factor, label: String(value(unit.Name) || 'conversion-based length unit') };
    };
    const projects = api.GetLineIDsWithType(model, types.IFCPROJECT);
    if (!projects.size()) return unknown;
    let result;
    for (let i = 0; i < projects.size(); i++) {
      const assignment = line(line(projects.get(i)).UnitsInContext);
      const units = assignment.Units.map(line).filter(unit => value(unit.UnitType) === 'LENGTHUNIT');
      if (units.length !== 1) return unknown;
      const unit = resolve(units[0]);
      if (result && result.factor !== unit.factor) return unknown;
      result = unit;
    }
    if (!result || !(result.factor > 0) || !Number.isFinite(result.factor)) return unknown;
    return { verified: true, metresPerUnit: result.factor, label: result.label };
  } catch { return unknown; }
}
