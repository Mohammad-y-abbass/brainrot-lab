import type { ProviderTestResult } from '@brainrot-lab/shared';
import { Check, TriangleAlert } from 'lucide-react';
import { errorMessage } from '@/lib/api';
import { cn } from '@/lib/cn';

interface TestResultProps {
  result: ProviderTestResult | undefined;
  error: Error | null;
  className?: string;
}

export function TestResult({ result, error, className }: TestResultProps) {
  if (!result && !error) return null;
  const ok = result?.ok ?? false;
  const Icon = ok ? Check : TriangleAlert;
  return (
    <p
      role="status"
      className={cn(
        'flex items-start gap-1.5 font-medium text-sm',
        ok ? 'text-ok' : 'text-danger',
        className,
      )}
    >
      <Icon aria-hidden className="mt-0.5 size-4 shrink-0" />
      <span>
        {result ? result.message : errorMessage(error)}
        {ok && result && ` (${(result.latencyMs / 1000).toFixed(1)} s)`}
      </span>
    </p>
  );
}
