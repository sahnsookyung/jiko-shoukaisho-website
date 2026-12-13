/**
 * ID constants for DOM elements used in the filter.
 */
export const IDS = {
    filter: 'event-horizon-filter',
    displacement: 'eh-displacement',
    blackHole: 'eh-blackhole'
} as const;

export interface EHConfig {
    diameter: number;
    strength: number;
}

/**
 * Calculates the exact intercept needed to map Neutral Gray (128) to 0.5.
 * This prevents the displacement map from shifting pixels when no force is applied.
 * @returns {number} The calibration intercept.
 */
export const getNeutralIntercept = (): number => (0.5 - 128 / 255);

/**
 * Determines settings based on current viewport size.
 * @returns {EHConfig} The calculated configuration.
 */
export const getConfig = (): EHConfig => {
    const minDim = Math.min(window.innerWidth, window.innerHeight);
    return {
        // The diameter affects the Schwarzschild radius as we use it in the feImage
        diameter: Math.max(150, minDim * 0.05),
        strength: Math.min(500, window.innerWidth * 0.05)
    };
};
