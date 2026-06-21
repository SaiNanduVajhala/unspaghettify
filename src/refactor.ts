import { OpenAI } from 'openai';

export interface ClearedError {
  line: number;
  column: number;
  severity: string;
  error_description: string;
  action_taken: string;
}

export interface RefactorResponse {
  clean_code: string;
  cleared_errors: ClearedError[];
}

export interface RefactorConfig {
  apiKey: string;
  apiUrl: string;
  modelName: string;
}

export async function requestRefactor(
  sourceCode: string,
  fileName: string,
  config: RefactorConfig
): Promise<RefactorResponse> {
  const openai = new OpenAI({
    apiKey: config.apiKey,
    baseURL: config.apiUrl,
  });

  const systemPrompt = `You are an elite software refactoring and optimization engine named unspaghettify.
Your job is to read code, identify spaghetti patterns (heavy nesting, messy flow, code smells), logical loops, and semantic bugs, and rewrite the code to be production-grade, clean, and modular.

RULES:
1. Do not break or change the core logic functionality or external behavior of the code.
2. Preserve original function top-to-bottom ordering in the file where possible to ensure clean diff matches.
3. Specialize in these key refactoring transformations:
   - **Monolith Splitting**: Split functions longer than 80 lines into smaller logical helper functions.
   - **Callback-to-Async**: Flatten callback hell (nested callbacks) or chain promises into clean async/await blocks with try/catch blocks.
   - **Dead-Code Purge**: Remove unused variables, imports, or dead execution branches.
   - **Magic Number Externalizer**: Relocate hardcoded magic numbers or config variables to a clear configuration block at the top of the file.
4. Clean up structural issues and fix clear semantic bugs or LLM hallucinations (e.g. referencing variables out of scope).
5. Preserve key inline comments/annotations that explain complex business rules, but clean up messy or desperation comments (e.g., "please just work").
6. You MUST output a JSON object containing exactly two fields:
   - "clean_code": The entire updated source code file as a single clean string.
   - "cleared_errors": An array of objects. Each object represents an issue you fixed and MUST have:
     - "line": The original line number in the input code where the issue was located.
     - "column": An approximate starting column number for the issue.
     - "severity": "SPAGHETTI_WARN" or "SEMANTIC_ERROR".
     - "error_description": A clear description of the spaghetti code smell or semantic error that was present.
     - "action_taken": What you did to refactor and resolve it.

Return ONLY the raw JSON object. Do not wrap it in markdown code blocks like \`\`\`json.`;

  const response = await openai.chat.completions.create({
    model: config.modelName,
    messages: [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: `File Name: ${fileName}\n\nCode to Refactor:\n${sourceCode}` },
    ],
    response_format: { type: 'json_object' },
    temperature: 0.1, // low temperature for precise refactoring
  });

  const rawContent = response.choices[0]?.message?.content;
  if (!rawContent) {
    throw new Error('No content returned from the API endpoint.');
  }

  try {
    const result: RefactorResponse = JSON.parse(rawContent);
    return result;
  } catch (error) {
    // If the model wrapped the output in backticks, try to strip them
    const cleanJSON = rawContent.replace(/^\s*```json/, '').replace(/```\s*$/, '').trim();
    return JSON.parse(cleanJSON) as RefactorResponse;
  }
}
