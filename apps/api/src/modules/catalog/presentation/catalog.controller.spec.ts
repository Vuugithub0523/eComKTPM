import { BadRequestException } from '@nestjs/common';
import { CommandBus, QueryBus } from '@nestjs/cqrs';
import { Test, type TestingModule } from '@nestjs/testing';
import { AuthenticationGuard } from '../../../shared/auth/authentication.guard';
import {
  CreateCategoryCommand,
  CreateProductCommand,
  DeleteCategoryCommand,
  DeleteProductCommand,
  UpdateCategoryCommand,
  UpdateProductCommand,
} from '../application/catalog.commands';
import { CatalogController } from './catalog.controller';

describe('CatalogController', () => {
  let module: TestingModule;
  let controller: CatalogController;
  let commands: { execute: jest.Mock };

  beforeEach(async () => {
    commands = { execute: jest.fn().mockResolvedValue({ ok: true }) };
    module = await Test.createTestingModule({
      controllers: [CatalogController],
      providers: [
        { provide: CommandBus, useValue: commands },
        { provide: QueryBus, useValue: { execute: jest.fn() } },
      ],
    })
      .overrideGuard(AuthenticationGuard)
      .useValue({ canActivate: () => true })
      .compile();
    controller = module.get(CatalogController);
  });

  afterEach(async () => {
    await module?.close();
  });

  it('dispatches product create, update, and soft-delete commands', async () => {
    const body = {
      name: 'Tee',
      categoryId: 'category-1',
      brand: 'Brand',
      variants: [{ sku: 'TEE-S', name: 'Small', price: 10 }],
    };

    await controller.createProduct(body, 'correlation-1');
    await controller.updateProduct(
      'product-1',
      { name: 'Updated tee' },
      'correlation-2',
    );
    await controller.deleteProduct('product-1', 'correlation-3');

    expect(commands.execute.mock.calls[0][0]).toBeInstanceOf(
      CreateProductCommand,
    );
    expect(commands.execute.mock.calls[0][0]).toMatchObject({
      input: body,
      correlationId: 'correlation-1',
    });
    expect(commands.execute.mock.calls[1][0]).toBeInstanceOf(
      UpdateProductCommand,
    );
    expect(commands.execute.mock.calls[1][0]).toMatchObject({
      productId: 'product-1',
      input: { name: 'Updated tee' },
      correlationId: 'correlation-2',
    });
    expect(commands.execute.mock.calls[2][0]).toBeInstanceOf(
      DeleteProductCommand,
    );
  });

  it('dispatches category create, update, and delete commands', async () => {
    await controller.createCategory({ name: 'Clothing', slug: 'clothing' });
    await controller.updateCategory('category-1', { parentId: null });
    await controller.deleteCategory('category-1');

    expect(commands.execute.mock.calls[0][0]).toBeInstanceOf(
      CreateCategoryCommand,
    );
    expect(commands.execute.mock.calls[1][0]).toBeInstanceOf(
      UpdateCategoryCommand,
    );
    expect(commands.execute.mock.calls[1][0]).toMatchObject({
      categoryId: 'category-1',
      parentId: null,
    });
    expect(commands.execute.mock.calls[2][0]).toBeInstanceOf(
      DeleteCategoryCommand,
    );
  });

  it('rejects malformed product input before dispatching a command', async () => {
    await expect(
      controller.createProduct({
        name: 'Tee',
        categoryId: 'category-1',
        brand: 'Brand',
        variants: [{ sku: 'TEE-S', name: 'Small', price: '10' }],
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(commands.execute).not.toHaveBeenCalled();
  });
});
