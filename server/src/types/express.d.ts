declare global {
  namespace Express {
    interface Request {
      /** Set by the authenticate middleware. */
      auth?: {
        userId: string;
        sessionId: string;
        businessId: string;
        roleId: string;
      };
      /** Convenience alias for auth.businessId. */
      businessId?: string;
    }
  }
}

export {};
