const fs = require('fs');
const html = fs.readFileSync('./public/user-portal.html', 'utf8');
const matches = html.match(/<script>([\s\S]*?)<\/script>/g);

matches.forEach((s, i) => {
  const code = s.replace(/<script>/, '').replace(/<\/script>/, '');
  const lines = code.split('\n');

  // 1. Find the syntax error via binary search
  let lo = 0, hi = lines.length;
  try { new Function(code); console.log(`Script block ${i+1}: ✅ No syntax errors`); }
  catch(e) {
    while (lo < hi - 1) {
      const mid = Math.floor((lo + hi) / 2);
      try { new Function(lines.slice(0, mid).join('\n')); lo = mid; }
      catch(_) { hi = mid; }
    }
    console.log(`Script block ${i+1}: ❌ Syntax error near script-line ${hi}`);
    console.log(`  Error: ${e.message}`);
    for (let j = Math.max(0, hi-3); j < Math.min(lines.length, hi+3); j++) {
      console.log(`  [${j+1}] ${lines[j]}`);
    }
  }

  // 2. Scan for common JS issues
  console.log('\n--- Additional Issue Scan ---');
  lines.forEach((line, idx) => {
    // Unclosed template expressions: ${ without closing }
    const open = (line.match(/\$\{/g)||[]).length;
    const close = (line.match(/\}/g)||[]).length;
    // Check for style attributes ending with }" instead of }"
    if (line.includes('var(--') && line.includes('?') && !line.match(/\}\s*;/)) {
      if (line.match(/var\(--[a-z]+\)'?\s*\)\s*;?\s*">/)) {
        console.log(`  ⚠️  Possibly missing } in template at script-line ${idx+1}: ${line.trim().substring(0,100)}`);
      }
    }
    // \\n in data URIs (should be \n)
    if (line.includes('"\\\\n"') || (line.includes('data:text/csv') && line.includes('\\\\n'))) {
      console.log(`  ⚠️  Escaped newline issue at script-line ${idx+1}: ${line.trim().substring(0,80)}`);
    }
    // alert-warning used but may not be defined
    if (line.includes("showAlert") && line.includes("'warning'")) {
      console.log(`  ℹ️  alert-warning class used at script-line ${idx+1} (check CSS)`);
    }
  });
});
