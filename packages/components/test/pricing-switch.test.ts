import { describe, it, expect, vi } from 'vitest';
import { createElement, type ComponentProps, type MouseEvent } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { Trigger } from '@radix-ui/react-tabs';
import { PricingSectionClient } from '../src/marketing/PricingSectionClient';

type TriggerProps = ComponentProps<typeof Trigger>;

const triggers = vi.hoisted(() => new Map<string, unknown>());

// Server rendering runs no event handlers, so the triggers only hand over their props
vi.mock('@radix-ui/react-tabs', () => ({
  Root: ({ children }: { children: unknown }) => children,
  List: ({ children }: { children: unknown }) => children,
  Trigger: (props: { value: string }) => {
    triggers.set(props.value, props);
    return null;
  },
}));

renderToStaticMarkup(
  createElement(PricingSectionClient, {
    plans: [{ name: 'Pro', price: '$29', yearlyPrice: '$290', features: [], cta: { label: 'Start', href: '/' } }],
    rows: [],
  }),
);

/** What a mouse down on the trigger of `value` calls `focus()` with. */
function focusCalls(value: string, mouse: { button: number; ctrlKey: boolean }): unknown[][] {
  const focus = vi.fn();
  const event = { ...mouse, currentTarget: { focus } } as unknown as MouseEvent<HTMLButtonElement>;
  (triggers.get(value) as TriggerProps).onMouseDown!(event);
  return focus.mock.calls;
}

describe.each(['monthly', 'yearly'])('the %s trigger of the price switch', (value) => {
  it('takes the focus without the ring of the keyboard on a click', () => {
    expect(focusCalls(value, { button: 0, ctrlKey: false })).toEqual([[{ focusVisible: false }]]);
  });

  it.each([
    { button: 2, ctrlKey: false },
    { button: 0, ctrlKey: true },
  ])('takes no focus on a mouse down that does not select: %o', (mouse) => {
    expect(focusCalls(value, mouse)).toEqual([]);
  });
});
