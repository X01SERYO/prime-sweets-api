export interface CloserNameQuery {
  findNames(userIds: string[]): Promise<Map<string, string>>;
}
