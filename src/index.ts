#!/usr/bin/env node

import { Command } from 'commander';
import fs from 'fs';
import path from 'path';
import dotenv from 'dotenv';
import readline from 'readline';
import { execSync } from 'child_process';
import { analyzeFile, analyzeContent, getComparativeMetrics, AnalysisResult } from './analyzer.js';
import { requestRefactor, RefactorConfig } from './refactor.js';

// Load .env files from the current folder
dotenv.config();

const program = new Command();

function askQuestion(query: string): Promise<string> {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });
  return new Promise((resolve) => {
    rl.question(query, (answer) => {
      rl.close();
      resolve(answer.trim());
    });
  });
}

function showBanner() {
  const YELLOW = '\x1b[33m';
  const GREEN = '\x1b[32m';
  const RESET = '\x1b[0m';
  const BOLD = '\x1b[1m';
  
  const banner = `
${YELLOW}   __  __           ____                __          __  __  _  ___       
  / / / /____  ____/ __ \\ ____ _ ____ _/ /_  ___   / /_/ /_(_)/ __/_  __ 
 / / / / __ \\/ ___/ /_/ // __ \`// __ \`/ __ \\/ _ \\ / __/ __/ / /_ / / / / 
/ /_/ / / / (__  ) ____// /_/ // /_/ / / / /  __// /_/ /_/ / __// /_/ /  
\\____/_/ /_/____/_/     \\__,_/ \\__, /_/ /_/\\___/ \\__/\\__/_/_/   \\__, /   
                              /____/                           /____/    ${RESET}

 ${BOLD}🍝 Pasta belongs on your plate, not in your codebase.${RESET}
 ${GREEN}------------------------------------------------------------------------${RESET}
`;
  console.log(banner);
}

function isGitDirty(): boolean {
  try {
    const status = execSync('git status --porcelain', {
      stdio: ['pipe', 'pipe', 'ignore'],
      encoding: 'utf-8'
    });
    return status.trim().length > 0;
  } catch (e) {
    return false; // not a git repo or git CLI not found
  }
}

function createBackup(filePath: string) {
  try {
    const backupPath = `${filePath}.bak`;
    fs.copyFileSync(filePath, backupPath);
    console.log(`💾 Backup created at: ${backupPath}`);
  } catch (err: any) {
    console.warn(`⚠️ Warning: Could not create backup file: ${err?.message}`);
  }
}

interface LcsDiffItem {
  type: 'added' | 'removed' | 'unchanged';
  lineNum: number;
  content: string;
}

function getLcsDiff(originalLines: string[], updatedLines: string[]): LcsDiffItem[] {
  const m = originalLines.length;
  const n = updatedLines.length;
  const dp: number[][] = Array.from({ length: m + 1 }, () => Array(n + 1).fill(0));

  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      if (originalLines[i - 1] === updatedLines[j - 1]) {
        dp[i][j] = dp[i - 1][j - 1] + 1;
      } else {
        dp[i][j] = Math.max(dp[i - 1][j], dp[i][j - 1]);
      }
    }
  }

  const diff: LcsDiffItem[] = [];
  let i = m, j = n;

  while (i > 0 || j > 0) {
    if (i > 0 && j > 0 && originalLines[i - 1] === updatedLines[j - 1]) {
      diff.unshift({ type: 'unchanged', lineNum: i, content: originalLines[i - 1] });
      i--;
      j--;
    } else if (j > 0 && (i === 0 || dp[i][j - 1] >= dp[i - 1][j])) {
      diff.unshift({ type: 'added', lineNum: j, content: updatedLines[j - 1] });
      j--;
    } else {
      diff.unshift({ type: 'removed', lineNum: i, content: originalLines[i - 1] });
      i--;
    }
  }
  return diff;
}

function printConsoleDiff(original: string, updated: string) {
  const originalLines = original.split(/\r?\n/);
  const updatedLines = updated.split(/\r?\n/);
  const diff = getLcsDiff(originalLines, updatedLines);

  const RED = '\x1b[31m';
  const GREEN = '\x1b[32m';
  const RESET = '\x1b[0m';
  const GRAY = '\x1b[90m';

  console.log('\n--- 📝 Proposed Refactoring Changes (Diff) ---');
  
  let contextLines: string[] = [];
  let inDiffBlock = false;

  for (let k = 0; k < diff.length; k++) {
    const item = diff[k];
    if (item.type === 'unchanged') {
      if (inDiffBlock) {
        contextLines.push(item.content);
        if (contextLines.length >= 2) {
          contextLines.forEach(l => console.log(`${GRAY}  ${l}${RESET}`));
          contextLines = [];
          inDiffBlock = false;
        }
      } else {
        contextLines.push(item.content);
        if (contextLines.length > 2) {
          contextLines.shift();
        }
      }
    } else {
      if (!inDiffBlock) {
        contextLines.forEach(l => console.log(`${GRAY}  ${l}${RESET}`));
        contextLines = [];
        inDiffBlock = true;
      }
      if (item.type === 'added') {
        console.log(`${GREEN}+ ${item.content}${RESET}`);
      } else if (item.type === 'removed') {
        console.log(`${RED}- ${item.content}${RESET}`);
      }
    }
  }
  if (inDiffBlock && contextLines.length > 0) {
    contextLines.forEach(l => console.log(`${GRAY}  ${l}${RESET}`));
  }
  console.log('-----------------------------------------------\n');
}

function getFilesToProcess(targetPath: string): string[] {
  if (targetPath.includes('*')) {
    const cleanPattern = targetPath.replace(/\\/g, '/');
    const parts = cleanPattern.split('/');
    let globDir = '';
    let extFilter = '';
    
    for (const part of parts) {
      if (part.includes('*')) {
        if (part.includes('.')) {
          extFilter = part.substring(part.indexOf('.'));
        }
        break;
      }
      globDir = globDir ? `${globDir}/${part}` : part;
    }
    
    const baseDir = globDir ? path.resolve(globDir) : process.cwd();
    if (fs.existsSync(baseDir) && fs.statSync(baseDir).isDirectory()) {
      return scanDirectoryRecursive(baseDir, extFilter);
    }
    return [];
  }

  const resolved = path.resolve(targetPath);
  if (!fs.existsSync(resolved)) {
    return [];
  }
  
  const stat = fs.statSync(resolved);
  if (stat.isDirectory()) {
    return scanDirectoryRecursive(resolved);
  }
  
  return [resolved];
}

function scanDirectoryRecursive(dir: string, filterExt?: string): string[] {
  let results: string[] = [];
  const list = fs.readdirSync(dir);
  
  for (const file of list) {
    const filePath = path.join(dir, file);
    const stat = fs.statSync(filePath);
    
    if (stat.isDirectory()) {
      if (file !== 'node_modules' && file !== 'dist' && file !== '.git') {
        results = results.concat(scanDirectoryRecursive(filePath, filterExt));
      }
    } else {
      const ext = path.extname(filePath);
      const isCodeFile = ['.js', '.jsx', '.ts', '.tsx', '.py'].includes(ext);
      if (isCodeFile && (!filterExt || ext === filterExt)) {
        results.push(filePath);
      }
    }
  }
  return results;
}

program
  .name('unspaghettify')
  .description('AI-powered spaghetti code untangler and logic checker')
  .version('1.0.0')
  .argument('<file>', 'Target file or directory to scan/refactor')
  .option('--fix', 'Execute AI refactoring to clear spaghetti and fix errors in-place')
  .option('--dry-run', 'Run refactoring and generate the report without modifying the source file')
  .option('--backup', 'Create a .bak backup file before modifying files in-place')
  .option('--ignore-git', 'Bypass the uncommitted git changes warning check')
  .option('--key <string>', 'API key for the OpenAI-compatible endpoint')
  .option('--url <string>', 'Base URL for the OpenAI-compatible API', 'https://api.deepseek.com/v1')
  .option('--model <string>', 'Model name to use for refactoring', 'deepseek-chat')
  .option('--report <string>', 'Custom filename for the output markdown report (default: unspaghettify-report.md)')
  .action(async (targetPathArg: string, options: any) => {
    showBanner();

    const files = getFilesToProcess(targetPathArg);
    if (files.length === 0) {
      console.error(`❌ Error: No valid code files found matching "${targetPathArg}"`);
      process.exit(1);
    }

    // Git Dirty Check
    if (!options.ignoreGit && isGitDirty()) {
      console.log('⚠️  Warning: You have uncommitted changes in your Git repository.');
      const gitResponse = await askQuestion('Would you like to proceed anyway? (y/n): ');
      if (gitResponse.toLowerCase() !== 'y' && gitResponse.toLowerCase() !== 'yes') {
        console.log('❌ Operation cancelled. Please commit or stash your changes.');
        process.exit(0);
      }
    }

    console.log(`🔍 Found ${files.length} file(s) to process.`);

    for (const filePath of files) {
      console.log(`\n🍝 Processing file: ${filePath}`);
      
      // 1. Run local static analysis
      const analysis = analyzeFile(filePath);
      
      console.log('--- 📊 Static Analysis Vibe Check ---');
      console.log(`Total Lines: ${analysis.totalLines}`);
      console.log(`Max Nesting Depth: ${analysis.maxNesting}`);
      console.log(`Desperation Comments: ${analysis.desperationComments.length}`);
      console.log(`Monolithic Functions (>50 lines): ${analysis.monolithicFunctions.length}`);
      console.log(`Spaghetti Score: ${analysis.spaghettiScore}`);
      console.log(`Vibe: ${analysis.spaghettiVibe}`);
      console.log('-------------------------------------\n');

      if (analysis.desperationComments.length > 0) {
        console.log('😅 Found Desperation Comments:');
        analysis.desperationComments.forEach(c => {
          console.log(`  Line ${c.line}: "${c.text}"`);
        });
        console.log('');
      }

      if (analysis.monolithicFunctions.length > 0) {
        console.log('🛑 Monolithic Functions Found:');
        analysis.monolithicFunctions.forEach(f => {
          console.log(`  Line ${f.startLine}: "${f.name}" spanning ${f.length} lines`);
        });
        console.log('');
      }

      // Generate static report immediately so the user always has a detailed issue file
      const reportFileName = options.report || 'unspaghettify-report.md';
      const reportPath = path.join(path.dirname(filePath), reportFileName);
      const staticReportContent = generateStaticMarkdownReport(analysis);
      fs.writeFileSync(reportPath, staticReportContent, 'utf-8');
      console.log(`📄 Static audit report generated at: ${reportPath}\n`);

      // 2. Ask user for confirmation if neither --fix nor --dry-run is passed
      let shouldRefactor = options.fix || options.dryRun;
      
      if (!shouldRefactor) {
        const answer = await askQuestion('Would you like unspaghettify to automatically clean up this file using AI? (y/n): ');
        if (answer.toLowerCase() === 'y' || answer.toLowerCase() === 'yes') {
          shouldRefactor = true;
          options.fix = true; // Set to true to execute normal in-place rewrite
        } else {
          console.log('💡 Understood! Please use the diagnostics above or the generated report to manually clean up your code.');
        }
      }

      if (shouldRefactor) {
        let apiKey = options.key || process.env.UNSPAGHETTIFY_API_KEY || process.env.OPENAI_API_KEY || process.env.DEEPSEEK_API_KEY;
        const apiUrl = options.url || process.env.UNSPAGHETTIFY_API_URL || 'https://api.deepseek.com/v1';
        const modelName = options.model || process.env.UNSPAGHETTIFY_MODEL || 'deepseek-chat';

        if (!apiKey) {
          apiKey = await askQuestion('🔑 Enter your OpenAI-compatible API Key: ');
          if (!apiKey) {
            console.error('❌ Error: API key is required. Please set UNSPAGHETTIFY_API_KEY environment variable, pass --key, or enter it when prompted.');
            process.exit(1);
          }
        }

        const refactorConfig: RefactorConfig = { apiKey, apiUrl, modelName };
        console.log(`🤖 Refactoring via ${modelName} on ${apiUrl}...`);

        try {
          const sourceCode = fs.readFileSync(filePath, 'utf-8');
          const refactorResult = await requestRefactor(sourceCode, path.basename(filePath), refactorConfig);

          const isDryRun = !!options.dryRun;
          
          if (isDryRun) {
            console.log('✨ [DRY RUN] Refactoring completed. Proposed changes:');
            printConsoleDiff(sourceCode, refactorResult.clean_code);
          } else {
            if (options.backup) {
              createBackup(filePath);
            }
            fs.writeFileSync(filePath, refactorResult.clean_code, 'utf-8');
            console.log('✨ [SUCCESS] Code refactored and overwritten successfully!');
          }

          // Update markdown report with AI comparative metrics
          const afterAnalysis = analyzeContent(refactorResult.clean_code, filePath);
          const reportContent = generateMarkdownReport(
            filePath,
            isDryRun,
            refactorResult.cleared_errors,
            analysis,
            afterAnalysis
          );

          fs.writeFileSync(reportPath, reportContent, 'utf-8');
          console.log(`📄 Refactored audit report updated at: ${reportPath}`);

        } catch (err: any) {
          console.error('❌ Refactoring failed:', err?.message || err);
        }
      }
    }
  });

function generateStaticMarkdownReport(analysis: any): string {
  const timestamp = new Date().toLocaleString();
  
  let md = `# 🍝 Unspaghettify Static Audit Log\n\n`;
  md += `**File:** \`${analysis.filePath}\`  \n`;
  md += `**Vibe Rating:** ${analysis.spaghettiVibe} | **Spaghetti Score:** ${analysis.spaghettiScore}  \n`;
  md += `**Timestamp:** ${timestamp}\n\n`;

  md += `## 📊 Local Static Metrics\n`;
  md += `- **Total Lines:** ${analysis.totalLines}\n`;
  md += `- **Max Nesting Depth:** ${analysis.maxNesting} levels\n`;
  md += `- **Desperation Comments:** ${analysis.desperationComments.length}\n`;
  md += `- **Monolithic Functions:** ${analysis.monolithicFunctions.length}\n\n`;

  md += `---\n\n`;
  md += `## 🚨 Detected Issues & Recommendations\n\n`;

  let issuesFound = false;

  if (analysis.maxNesting > 4) {
    issuesFound = true;
    md += `### ⚠️ Deep Nesting (Max nesting: ${analysis.maxNesting})\n`;
    md += `* **Severity:** Warning\n`;
    md += `* **Issue:** Execution logic is deeply nested, making it hard to follow and maintain.\n`;
    md += `* **How to Solve:** Flatten conditional chains by using guard clauses, extracting inner loops into standalone helper functions, or using lookup maps instead of nested \`if-else\` blocks.\n\n`;
  }

  if (analysis.desperationComments.length > 0) {
    issuesFound = true;
    analysis.desperationComments.forEach((c: any) => {
      md += `### ⚠️ Line ${c.line} — Desperation Comment\n`;
      md += `* **Severity:** Warning\n`;
      md += `* **Comment:** \`${c.text}\`\n`;
      md += `* **How to Solve:** Review this block of code. Comments expressing uncertainty or panic usually indicate fragile hot-fixes. Clean the logic to make it robust and remove the comment.\n\n`;
    });
  }

  if (analysis.monolithicFunctions.length > 0) {
    issuesFound = true;
    analysis.monolithicFunctions.forEach((f: any) => {
      md += `### 🛑 Line ${f.startLine} — Monolithic Function (\`${f.name}\`)\n`;
      md += `* **Severity:** Error\n`;
      md += `* **Issue:** Function length is ${f.length} lines, which exceeds the recommended 50-line single responsibility limit.\n`;
      md += `* **How to Solve:** Extract sub-tasks inside this function into smaller, well-named helper functions.\n\n`;
    });
  }

  if (!issuesFound) {
    md += `### 🎉 No major static issues found!\n`;
    md += `Your code structure looks clean and well-factored.\n`;
  }

  return md;
}

function generateMarkdownReport(
  filePath: string,
  isDryRun: boolean,
  clearedErrors: any[],
  beforeAnalysis: AnalysisResult,
  afterAnalysis: AnalysisResult
): string {
  const statusStr = isDryRun ? '✨ Dry Run Completed' : '✨ Cleaned Successfully';
  const timestamp = new Date().toLocaleString();
  const metrics = getComparativeMetrics(beforeAnalysis, afterAnalysis);
  
  let md = `# 🍝 Unspaghettify Audit Log\n\n`;
  md += `**File:** \`${filePath}\`  \n`;
  md += `**Status:** ${statusStr} | **Total Fixed:** ${clearedErrors.length} Anomalies  \n`;
  md += `**Timestamp:** ${timestamp}\n\n`;

  md += `## 📊 Before vs. After Code Metrics\n\n`;
  md += `| Metric | Before | After | Change |\n`;
  md += `| :--- | :---: | :---: | :---: |\n`;
  md += `| **Spaghetti Score** | ${beforeAnalysis.spaghettiScore} | ${afterAnalysis.spaghettiScore} | ${metrics.scoreImprovement >= 0 ? '🟢 -' : '🔴 +'}${Math.abs(metrics.scoreImprovement)} |\n`;
  md += `| **Vibe Rating** | ${beforeAnalysis.spaghettiVibe} | ${afterAnalysis.spaghettiVibe} | - |\n`;
  md += `| **Total Lines** | ${beforeAnalysis.totalLines} | ${afterAnalysis.totalLines} | ${metrics.linesSaved >= 0 ? '🟢 -' : '🔴 +'}${Math.abs(metrics.linesSaved)} lines |\n`;
  md += `| **Max Nesting Depth** | ${beforeAnalysis.maxNesting} | ${afterAnalysis.maxNesting} | ${metrics.nestingReduction >= 0 ? '🟢 -' : '🔴 +'}${Math.abs(metrics.nestingReduction)} levels |\n`;
  md += `| **Desperation Comments** | ${beforeAnalysis.desperationComments.length} | ${afterAnalysis.desperationComments.length} | ${metrics.commentsResolved >= 0 ? '🟢 -' : '🔴 +'}${Math.abs(metrics.commentsResolved)} resolved |\n`;
  md += `| **Monolithic Functions** | ${beforeAnalysis.monolithicFunctions.length} | ${afterAnalysis.monolithicFunctions.length} | ${metrics.monolithsResolved >= 0 ? '🟢 -' : '🔴 +'}${Math.abs(metrics.monolithsResolved)} resolved |\n\n`;

  md += `---\n\n`;

  if (clearedErrors.length === 0) {
    md += `### 🎉 No major anomalies detected or refactored!\n`;
    md += `The AI engine verified the structure and found it clean.\n`;
  } else {
    md += `## 🛠️ Refactored Anomalies\n\n`;
    clearedErrors.forEach((error) => {
      const severityIcon = error.severity === 'SEMANTIC_ERROR' ? '🛑' : '⚠️';
      const severityName = error.severity === 'SEMANTIC_ERROR' ? 'Semantic Error' : 'Spaghetti Warn';
      
      md += `### ${severityIcon} Line ${error.line} — ${severityName}\n`;
      md += `* **Issue:** ${error.error_description}\n`;
      md += `* **Action Taken:** ${error.action_taken}\n\n`;
    });
  }

  return md;
}

program.parse(process.argv);
