import React from 'react';
import { Pressable, Platform } from 'react-native';

/**
 * Tactile button wrapper implementing snappy ease-out press scale feedback.
 */
export default function PressableScale({ style, disabled, children, ...rest }) {
  return (
    <Pressable
      disabled={disabled}
      style={({ pressed, hovered }) => [
        Platform.OS === 'web' && {
          cursor: disabled ? 'not-allowed' : 'pointer',
          transition: 'transform 140ms cubic-bezier(0.23, 1, 0.32, 1), opacity 140ms ease-out',
        },
        typeof style === 'function' ? style({ pressed, hovered }) : style,
        hovered && !pressed && !disabled && Platform.OS === 'web' && { opacity: 0.94 },
        pressed && !disabled && { transform: [{ scale: 0.97 }], opacity: 0.9 },
      ]}
      {...rest}
    >
      {children}
    </Pressable>
  );
}
