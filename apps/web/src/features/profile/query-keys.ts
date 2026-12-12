export const profileKeys = {
  all: ["profile"] as const,
  me: () => [...profileKeys.all, "me"] as const,
  preview: () => [...profileKeys.all, "preview"] as const,
  qualifications: () => [...profileKeys.all, "qualifications"] as const,
  researchInterests: () => [...profileKeys.all, "research-interests"] as const
};

export const researchAreaKeys = {
  all: ["research-areas"] as const,
  list: (params: { search?: string; page?: number; limit?: number } = {}) =>
    [...researchAreaKeys.all, "list", params] as const
};
