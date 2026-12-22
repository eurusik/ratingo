import { InfiniteQueryObserver, QueryClient, QueryObserver } from '@tanstack/react-query';
import { interruptFetches, markStaleAndResumeFetches } from '../interrupted-fetches';

const KEY = ['list'];
const never = () => new Promise<never>(() => {});

describe('interrupted fetches', () => {
  it('runs an interrupted refresh again', async () => {
    const queryClient = new QueryClient();
    const queryFn = jest.fn().mockResolvedValueOnce('old').mockImplementationOnce(never);
    queryFn.mockResolvedValue('new');
    const observer = new QueryObserver(queryClient, { queryKey: KEY, queryFn });
    const stop = observer.subscribe(() => {});
    await queryClient.refetchQueries({ queryKey: KEY }, { cancelRefetch: false });
    void observer.refetch();

    await interruptFetches(queryClient, { queryKey: KEY });
    expect(queryClient.isFetching()).toBe(0);
    markStaleAndResumeFetches(queryClient, KEY);
    await queryClient.refetchQueries({ queryKey: KEY }, { cancelRefetch: false });

    expect(queryClient.getQueryData(KEY)).toBe('new');
    expect(queryFn).toHaveBeenCalledTimes(3);
    stop();
  });

  it('goes on loading the next page', async () => {
    const queryClient = new QueryClient();
    const queryFn = jest.fn().mockResolvedValueOnce('first').mockImplementationOnce(never);
    queryFn.mockResolvedValue('second');
    const observer = new InfiniteQueryObserver(queryClient, {
      queryKey: KEY,
      queryFn,
      initialPageParam: 0,
      getNextPageParam: (_last: unknown, pages: unknown[]) => pages.length,
    });
    const stop = observer.subscribe(() => {});
    await queryClient.refetchQueries({ queryKey: KEY }, { cancelRefetch: false });
    void observer.fetchNextPage();

    await interruptFetches(queryClient, { queryKey: KEY });
    markStaleAndResumeFetches(queryClient, KEY);
    expect(observer.getCurrentResult().isFetchingNextPage).toBe(true);
    await queryClient.refetchQueries({ queryKey: KEY }, { cancelRefetch: false });

    expect(queryClient.getQueryData(KEY)).toMatchObject({ pages: ['first', 'second'] });
    stop();
  });

  it('starts nothing that was not interrupted', () => {
    const queryClient = new QueryClient();
    queryClient.setQueryData(KEY, 'seen');

    markStaleAndResumeFetches(queryClient, KEY);

    expect(queryClient.isFetching()).toBe(0);
    expect(queryClient.getQueryState(KEY)?.isInvalidated).toBe(true);
  });
});
