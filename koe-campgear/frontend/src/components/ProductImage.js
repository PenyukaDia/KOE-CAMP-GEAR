import React, { useEffect, useState } from 'react';
import { Image, View, Platform, StyleSheet } from 'react-native';
import { PLACEHOLDER_IMAGE, resolveImageUrl } from '../api/client';

/**
 * Renders a proportional product image with fixed aspect-ratio, object-fit cover,
 * optional web hover zoom, and automatic offline/error fallback.
 */
export default function ProductImage({
  uri,
  style,
  resizeMode = 'cover',
  aspectRatio,
  hoverZoom = false,
  fallbackUri = PLACEHOLDER_IMAGE,
}) {
  const [failed, setFailed] = useState(false);
  const [hovered, setHovered] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [uri]);

  const sourceUri = failed ? fallbackUri : (uri ? resolveImageUrl(uri) : fallbackUri);
  const flatStyle = StyleSheet.flatten(style) || {};

  const containerStyle = [
    styles.container,
    flatStyle,
    aspectRatio ? { aspectRatio } : null,
  ];

  const imgStyle = [
    styles.img,
    Platform.OS === 'web' && {
      objectFit: resizeMode === 'contain' ? 'contain' : 'cover',
      objectPosition: 'center',
      transition: 'transform 220ms cubic-bezier(0.23, 1, 0.32, 1)',
      transform: hoverZoom && hovered ? [{ scale: 1.05 }] : [{ scale: 1 }],
    },
  ];

  const webHoverProps =
    Platform.OS === 'web' && hoverZoom
      ? {
          onMouseEnter: () => setHovered(true),
          onMouseLeave: () => setHovered(false),
        }
      : {};

  return (
    <View style={containerStyle} {...webHoverProps}>
      <Image
        source={{ uri: sourceUri }}
        style={imgStyle}
        resizeMode={resizeMode}
        onError={() => {
          if (!failed) setFailed(true);
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    overflow: 'hidden',
    backgroundColor: '#E8EFE9',
  },
  img: {
    width: '100%',
    height: '100%',
  },
});
