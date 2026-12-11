import { createAppValidationPipe } from '../../common/validation-pipe';
import { CreateTemplateDto } from './create-template.dto';

const minimalStructure = {
  system: 'dnd5e',
  version: 1,
  tabs: [],
};

describe('CreateTemplateDto validation', () => {
  const pipe = createAppValidationPipe();
  const metadata = {
    type: 'body' as const,
    metatype: CreateTemplateDto,
    data: '',
  };

  it('trims valid template names', async () => {
    const result = (await pipe.transform(
      {
        name: '  D&D 5e Hero  ',
        structure: minimalStructure,
      },
      metadata,
    )) as CreateTemplateDto;

    expect(result.name).toBe('D&D 5e Hero');
  });

  it('rejects empty or whitespace-only template names', async () => {
    await expect(
      pipe.transform(
        {
          name: '   ',
          structure: minimalStructure,
        },
        metadata,
      ),
    ).rejects.toThrow();

    await expect(
      pipe.transform(
        {
          name: '',
          structure: minimalStructure,
        },
        metadata,
      ),
    ).rejects.toThrow();
  });
});
