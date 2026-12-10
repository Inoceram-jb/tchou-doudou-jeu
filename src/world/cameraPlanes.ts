/**
 * Plans de la caméra du monde (m). Le plan proche reste à 0,1 m : à 0,3 m (essayé pour B6,
 * addendum 0.1.1), il coupe le tableau de bord et le toit de la vue cabine, posés tout près de
 * l'œil. Le tampon de profondeur distingue alors ≈ 5 cm à 300 m : les couches lointaines doivent
 * être séparées de bien plus (voir `HORIZON_RADII`, testé).
 */
export const CAMERA_NEAR = 0.1;
export const CAMERA_FAR = 350;
