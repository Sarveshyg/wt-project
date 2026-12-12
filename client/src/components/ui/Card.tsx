import React, { type HTMLAttributes } from 'react';

interface CardProps extends HTMLAttributes<HTMLDivElement> {
  padded?: boolean;
}

export function Card({ padded = false, className = '', ...props }: CardProps) {
  return <div className={`card ${padded ? 'card-padded' : ''} ${className}`.trim()} {...props} />;
}
