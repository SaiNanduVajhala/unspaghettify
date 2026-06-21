import fs from 'fs';

export interface AnalysisResult {
  filePath: string;
  totalLines: number;
  maxNesting: number;
  desperationComments: { line: number; text: string }[];
  monolithicFunctions: { startLine: number; length: number; name: string }[];
  spaghettiScore: number;
  spaghettiVibe: string;
}

export interface ComparativeMetrics {
  linesSaved: number;
  nestingReduction: number;
  commentsResolved: number;
  monolithsResolved: number;
  scoreImprovement: number;
  beforeVibe: string;
  afterVibe: string;
}

const DESPERATION_PATTERNS = [
  /please\s+just\s+work/i,
  /i\s+will\s+fix\s+this\s+later/i,
  /hack/i,
  /temporary\s+fix/i,
  /what\s+is\s+this/i,
  /wtf/i,
  /magic/i,
  /bypass/i,
  /just\s+work/i,
  /don't\s+touch/i
];

export function analyzeContent(content: string, filePath: string): AnalysisResult {
  const lines = content.split(/\r?\n/);
  
  let maxNesting = 0;
  let currentNesting = 0;
  const desperationComments: { line: number; text: string }[] = [];
  const monolithicFunctions: { startLine: number; length: number; name: string }[] = [];
  
  // Basic function block tracking (heuristics for JS/TS/Python)
  let functionStartLine = -1;
  let functionIndent = -1;
  let functionName = '';
  
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const trimmed = line.trim();
    
    // 1. Desperation Comments check
    if (trimmed.startsWith('//') || trimmed.startsWith('#') || trimmed.includes('/*')) {
      for (const pattern of DESPERATION_PATTERNS) {
        if (pattern.test(trimmed)) {
          desperationComments.push({ line: i + 1, text: trimmed });
          break;
        }
      }
    }
    
    // 2. Indentation-based Nesting level check
    const match = line.match(/^(\s*)/);
    const leadingWhitespace = match ? match[1] : '';
    const spaces = leadingWhitespace.replace(/\t/g, '    ').length;
    const nesting = Math.floor(spaces / 4); // assume 4 spaces per indent level
    if (trimmed.length > 0) {
      currentNesting = nesting;
      if (currentNesting > maxNesting) {
        maxNesting = currentNesting;
      }
    }
    
    // 3. Simple Monolithic function detection
    const funcMatch = trimmed.match(/(?:function\s+(\w+)|const\s+(\w+)\s*=\s*(?:\([^)]*\)|[^=]+)=>\s*\{|def\s+(\w+)\s*\()/);
    if (funcMatch) {
      const name = funcMatch[1] || funcMatch[2] || funcMatch[3] || 'anonymous';
      if (functionStartLine === -1) {
        functionStartLine = i + 1;
        functionIndent = spaces;
        functionName = name;
      }
    }
    
    // If the indentation drops back to the function's level (or below), function ended
    if (functionStartLine !== -1 && i + 1 > functionStartLine) {
      if (trimmed.length > 0 && spaces <= functionIndent && !trimmed.startsWith('}') && !trimmed.startsWith(')')) {
        const length = (i + 1) - functionStartLine;
        if (length > 50) {
          monolithicFunctions.push({ startLine: functionStartLine, length, name: functionName });
        }
        functionStartLine = -1;
      }
    }
  }

  // Handle case where function extends to the end of the file
  if (functionStartLine !== -1) {
    const length = lines.length - functionStartLine;
    if (length > 50) {
      monolithicFunctions.push({ startLine: functionStartLine, length, name: functionName });
    }
  }
  
  // Calculate spaghetti score
  let score = 0;
  score += maxNesting * 12; // each nesting level contributes 12 points
  score += desperationComments.length * 15; // 15 points per desperation comment
  score += monolithicFunctions.length * 25; // 25 points per huge function
  if (lines.length > 250) score += 20;
  
  let vibe = 'Crisp & Clean 🟢';
  if (score > 35 && score <= 70) {
    vibe = 'Slightly Tangled 🟡';
  } else if (score > 70) {
    vibe = 'Mom\'s Spaghetti 🛑';
  }
  
  return {
    filePath,
    totalLines: lines.length,
    maxNesting,
    desperationComments,
    monolithicFunctions,
    spaghettiScore: score,
    spaghettiVibe: vibe
  };
}

export function analyzeFile(filePath: string): AnalysisResult {
  const content = fs.readFileSync(filePath, 'utf-8');
  return analyzeContent(content, filePath);
}

export function getComparativeMetrics(
  before: AnalysisResult,
  after: AnalysisResult
): ComparativeMetrics {
  return {
    linesSaved: before.totalLines - after.totalLines,
    nestingReduction: before.maxNesting - after.maxNesting,
    commentsResolved: before.desperationComments.length - after.desperationComments.length,
    monolithsResolved: before.monolithicFunctions.length - after.monolithicFunctions.length,
    scoreImprovement: before.spaghettiScore - after.spaghettiScore,
    beforeVibe: before.spaghettiVibe,
    afterVibe: after.spaghettiVibe
  };
}
