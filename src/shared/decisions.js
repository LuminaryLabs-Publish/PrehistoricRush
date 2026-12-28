// Compile a closed vocabulary once. No executable scene strings or async work in ticks.
const tests={
  eq:(a,b)=>a===b, lt:(a,b)=>a<b, gt:(a,b)=>a>b, gte:(a,b)=>a>=b
};
function compile({inputs,rows,otherwise}){
  if(!Array.isArray(inputs)||new Set(inputs).size!==inputs.length||otherwise===undefined)
    throw Error('Invalid decision signature');
  const branches=rows.map(([conditions,value])=>{
    if(!conditions.length||value===undefined)throw Error('Incomplete decision');
    const checks=conditions.map(([name,op,target])=>{
      const index=inputs.indexOf(name);
      if(index<0||!Object.hasOwn(tests,op))throw Error('Unknown predicate '+name+' '+op);
      const test=tests[op];
      return args=>test(args[index],target);
    });
    return {checks,value};
  });
  return (...args)=>{
    if(args.length!==inputs.length)throw Error('Missing decision input');
    outer:for(const branch of branches){
      for(const matches of branch.checks)if(!matches(args))continue outer;
      return branch.value;
    }
    return otherwise;
  };
}
export function decisions(system){
  return Object.freeze(Object.fromEntries(Object.entries(system.rules).map(([name,rule])=>[name,compile(rule)])));
}
