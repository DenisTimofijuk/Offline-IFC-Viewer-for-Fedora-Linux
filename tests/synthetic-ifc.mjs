// Authored public test geometry only. No private IFC or derived data belongs here.
// A 2 x 3 x 4 metre rectangular prism, plus a separate 1 m cube at x=5 m.
export function syntheticIfc(unit = 'metre', { separation = 5, multipleParts = false } = {}) {
  const factor = { metre: 1, millimetre: .001, foot: .3048, unknown: 1 }[unit];
  const n = value => String(value / factor);
  const lengthUnit = unit === 'millimetre' ? '#10=IFCSIUNIT(*,.LENGTHUNIT.,.MILLI.,.METRE.);'
    : unit === 'foot' ? "#10=IFCCONVERSIONBASEDUNIT(#12,.LENGTHUNIT.,'foot',#13);\n#12=IFCDIMENSIONALEXPONENTS(1,0,0,0,0,0,0);\n#13=IFCMEASUREWITHUNIT(IFCLENGTHMEASURE(0.3048),#14);\n#14=IFCSIUNIT(*,.LENGTHUNIT.,$,.METRE.);"
    : '#10=IFCSIUNIT(*,.LENGTHUNIT.,$,.METRE.);';
  return `ISO-10303-21;
HEADER;
FILE_DESCRIPTION(('Public synthetic dimensions fixture'),'2;1');
FILE_NAME('synthetic.ifc','2026-01-01T00:00:00',(),(),'Offline IFC Viewer tests','','');
FILE_SCHEMA(('IFC4'));
ENDSEC;
DATA;
#1=IFCPROJECT('0Jx1zMAvP5s8K0L7hQb9nA',$,'Synthetic project',$,$,$,$,(#5),${unit === 'unknown' ? '$' : '#11'});
#2=IFCCARTESIANPOINT((0.,0.,0.));
#3=IFCDIRECTION((0.,0.,1.));
#4=IFCAXIS2PLACEMENT3D(#2,$,$);
#5=IFCGEOMETRICREPRESENTATIONCONTEXT($,'Model',3,1.E-5,#4,$);
${lengthUnit}
#11=IFCUNITASSIGNMENT((#10));
#20=IFCRECTANGLEPROFILEDEF(.AREA.,$,$,${n(2)},${n(3)});
#21=IFCEXTRUDEDAREASOLID(#20,#4,#3,${n(4)});
#22=IFCSHAPEREPRESENTATION(#5,'Body','SweptSolid',(#21));
#23=IFCPRODUCTDEFINITIONSHAPE($,$,(#22));
#24=IFCLOCALPLACEMENT($,#4);
#25=IFCBUILDINGELEMENTPROXY('1Jx1zMAvP5s8K0L7hQb9nA',$,'Known prism',$,$,#24,#23,$,.NOTDEFINED.);
#30=IFCRECTANGLEPROFILEDEF(.AREA.,$,$,${n(1)},${n(1)});
#31=IFCEXTRUDEDAREASOLID(#30,#4,#3,${n(1)});
#32=IFCSHAPEREPRESENTATION(#5,'Body','SweptSolid',(#31${multipleParts ? ',#53' : ''}));
#33=IFCPRODUCTDEFINITIONSHAPE($,$,(#32));
#34=IFCCARTESIANPOINT((${n(separation)},0.,0.));
#35=IFCAXIS2PLACEMENT3D(#34,$,$);
#36=IFCLOCALPLACEMENT($,#35);
#37=IFCBUILDINGELEMENTPROXY('2Jx1zMAvP5s8K0L7hQb9nA',$,'Separate cube',$,$,#36,#33,$,.NOTDEFINED.);
#40=IFCPROPERTYSINGLEVALUE('Public test length',$,IFCLENGTHMEASURE(${n(2)}),$);
#41=IFCPROPERTYSINGLEVALUE('Untrusted text',$,IFCTEXT('<img src=x onerror=alert(1)>'),$);
#42=IFCPROPERTYSET('3Jx1zMAvP5s8K0L7hQb9nA',$,'Synthetic pset',$,(#40,#41));
#43=IFCRELDEFINESBYPROPERTIES('0Kx1zMAvP5s8K0L7hQb9nA',$,$,$,(#25),#42);
#44=IFCPROPERTYSINGLEVALUE('Type flag',$,IFCBOOLEAN(.T.),$);
#45=IFCPROPERTYSET('1Kx1zMAvP5s8K0L7hQb9nA',$,'Synthetic type pset',$,(#44));
#46=IFCBUILDINGELEMENTPROXYTYPE('2Kx1zMAvP5s8K0L7hQb9nA',$,'Synthetic type',$,$,(#45),$,$,$,.NOTDEFINED.);
#47=IFCRELDEFINESBYTYPE('3Kx1zMAvP5s8K0L7hQb9nA',$,$,$,(#25),#46);
#48=IFCQUANTITYLENGTH('Public length',$,$,${n(2)},$);
#49=IFCELEMENTQUANTITY('0Lx1zMAvP5s8K0L7hQb9nA',$,'Synthetic quantities',$,$,(#48));
#50=IFCRELDEFINESBYPROPERTIES('1Lx1zMAvP5s8K0L7hQb9nA',$,$,$,(#25),#49);
${multipleParts ? `#51=IFCCARTESIANPOINT((${n(2)},0.,0.));
#52=IFCAXIS2PLACEMENT3D(#51,$,$);
#53=IFCEXTRUDEDAREASOLID(#30,#52,#3,${n(1)});` : ''}
ENDSEC;
END-ISO-10303-21;`;
}
