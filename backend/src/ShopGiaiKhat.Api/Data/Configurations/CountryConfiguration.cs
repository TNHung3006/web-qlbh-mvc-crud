using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using ShopGiaiKhat.Api.Data.Entities;

namespace ShopGiaiKhat.Api.Data.Configurations;

public class CountryConfiguration : IEntityTypeConfiguration<Country>
{
    public void Configure(EntityTypeBuilder<Country> builder)
    {
        builder.ToTable("Countries");
        builder.HasKey(x => x.Code);

        builder.Property(x => x.Code).HasMaxLength(10).IsUnicode(false).ValueGeneratedNever();
        builder.Property(x => x.Name).HasMaxLength(100).IsRequired();
    }
}
