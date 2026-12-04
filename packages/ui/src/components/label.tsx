import * as React from 'react';

import { cn } from '../lib/cn';

export type LabelProps = React.ComponentProps<'label'>;

function Label({ className, ...props }: LabelProps) {
  return (
    <label
      className={cn(
        'text-sm font-medium leading-none text-foreground peer-disabled:cursor-not-allowed peer-disabled:opacity-70',
        className,
      )}
      {...props}
    />
  );
}

export { Label };
