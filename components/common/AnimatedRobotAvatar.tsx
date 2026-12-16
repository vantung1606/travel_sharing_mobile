import React, { useEffect, useRef } from 'react';
import { Animated, Easing, Image, StyleProp, StyleSheet, View, ViewStyle } from 'react-native';

const AI_ROBOT_AVATAR = require('../../assets/images/ai-travel-robot.png');

interface AnimatedRobotAvatarProps {
  size?: number;
  showAura?: boolean;
  style?: StyleProp<ViewStyle>;
}

/**
 * Avatar Robot AI chuyển động nhẹ (nhún nổi + vòng sáng thở) đồng bộ với Web.
 */
export function AnimatedRobotAvatar({
  size = 40,
  showAura = true,
  style,
}: AnimatedRobotAvatarProps) {
  const bob = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(bob, {
          toValue: 1,
          duration: 1400,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(bob, {
          toValue: 0,
          duration: 1400,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [bob]);

  const translateY = bob.interpolate({
    inputRange: [0, 1],
    outputRange: [0, -2.5],
  });
  const rotate = bob.interpolate({
    inputRange: [0, 1],
    outputRange: ['-1.5deg', '1.5deg'],
  });
  const auraScale = bob.interpolate({
    inputRange: [0, 1],
    outputRange: [0.96, 1.09],
  });
  const auraOpacity = bob.interpolate({
    inputRange: [0, 1],
    outputRange: [0.28, 0.65],
  });

  const radius = size / 2;

  return (
    <View style={[styles.wrap, { width: size, height: size }, style]}>
      {showAura && (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.aura,
            {
              width: size + 4,
              height: size + 4,
              borderRadius: (size + 4) / 2,
              opacity: auraOpacity,
              transform: [{ scale: auraScale }],
            },
          ]}
        />
      )}
      <Animated.View
        style={[
          styles.avatarFrame,
          {
            width: size,
            height: size,
            borderRadius: radius,
            transform: [{ translateY }, { rotate }],
          },
        ]}
      >
        <Image
          source={AI_ROBOT_AVATAR}
          style={{ width: size, height: size, borderRadius: radius }}
          resizeMode="cover"
        />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  aura: {
    position: 'absolute',
    backgroundColor: 'rgba(196, 114, 71, 0.35)',
  },
  avatarFrame: {
    overflow: 'hidden',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: 'rgba(196, 114, 71, 0.4)',
  },
});

