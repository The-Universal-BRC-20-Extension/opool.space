/**
 * Configuration plateforme pour le mint OP_RETURN
 * Configuration centralisée pour faciliter les modifications
 */
export const PLATFORM_CONFIG = {
  /** Adresse fixe pour recevoir les fees plateforme */
  FEE_ADDRESS: 'bc1qcy84362yuen0xu5fshs24yf05y6yalk02tmn8uv32ucfnsk3kp8qpfwv0n', // TODO: Configurer selon environnement
  
  /** Montant des fees plateforme en satoshis */
  FEE_AMOUNT: 546,
  
  /** Fee rate par défaut en sat/vB */
  DEFAULT_FEE_RATE: 2,
  
  /** Seuil de poussière minimum pour un output change en satoshis */
  DUST_THRESHOLD: 330,
  
  /** URL de l'explorer pour afficher les transactions */
  EXPLORER_URL: 'https://opool.space',
};

