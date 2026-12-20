export interface ReviewerNameQuery {
  findNames(userIds: string[]): Promise<Map<string, string>>;
}
