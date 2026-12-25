using Microsoft.EntityFrameworkCore;
using ShopGiaiKhat.Api.Data.Entities;

namespace ShopGiaiKhat.Api.Data;

public class AppDbContext : DbContext
{
    public AppDbContext(DbContextOptions<AppDbContext> options) : base(options)
    {
    }

    public DbSet<Province> Provinces => Set<Province>();
    public DbSet<Ward> Wards => Set<Ward>();
    public DbSet<Country> Countries => Set<Country>();
    public DbSet<ProductGroup> ProductGroups => Set<ProductGroup>();
    public DbSet<Category> Categories => Set<Category>();
    public DbSet<Brand> Brands => Set<Brand>();
    public DbSet<Unit> Units => Set<Unit>();
    public DbSet<Product> Products => Set<Product>();
    public DbSet<User> Users => Set<User>();
    public DbSet<RefreshToken> RefreshTokens => Set<RefreshToken>();
    public DbSet<Supplier> Suppliers => Set<Supplier>();
    public DbSet<Voucher> Vouchers => Set<Voucher>();
    public DbSet<SalesOrder> SalesOrders => Set<SalesOrder>();
    public DbSet<SalesOrderItem> SalesOrderItems => Set<SalesOrderItem>();
    public DbSet<PurchaseOrder> PurchaseOrders => Set<PurchaseOrder>();
    public DbSet<PurchaseOrderItem> PurchaseOrderItems => Set<PurchaseOrderItem>();
    public DbSet<InventoryTransaction> InventoryTransactions => Set<InventoryTransaction>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        base.OnModelCreating(modelBuilder);

        modelBuilder.ApplyConfigurationsFromAssembly(typeof(AppDbContext).Assembly);

        // Configure RowVersion for cross-provider compatibility:
        // SQL Server uses native auto-generated rowversion columns;
        // SQLite lacks auto-generated rowversion, so use an explicit 8-byte concurrency token.
        var isSqlite = Database.IsSqlite();

        if (isSqlite)
        {
            modelBuilder.Entity<Product>()
                .Property(x => x.RowVersion)
                .IsConcurrencyToken()
                .IsRequired()
                .ValueGeneratedNever();

            modelBuilder.Entity<Voucher>()
                .Property(x => x.RowVersion)
                .IsConcurrencyToken()
                .IsRequired()
                .ValueGeneratedNever();
        }
        else
        {
            modelBuilder.Entity<Product>()
                .Property(x => x.RowVersion)
                .IsRowVersion()
                .IsRequired();

            modelBuilder.Entity<Voucher>()
                .Property(x => x.RowVersion)
                .IsRowVersion()
                .IsRequired();
        }

        // Safety net: ensure every foreign key uses Restrict delete behavior.
        foreach (var fk in modelBuilder.Model.GetEntityTypes().SelectMany(e => e.GetForeignKeys()))
        {
            fk.DeleteBehavior = DeleteBehavior.Restrict;
        }
    }
}
