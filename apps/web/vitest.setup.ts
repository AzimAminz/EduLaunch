import '@testing-library/jest-dom/vitest';
import { cleanup, configure } from '@testing-library/react';
import { afterEach } from 'vitest';

afterEach(() => cleanup());

// How long findBy… and waitFor wait; one second is not enough on a small CI machine.
configure({ asyncUtilTimeout: 5_000 });
